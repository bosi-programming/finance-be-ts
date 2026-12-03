---
type: architecture-rules
target: .
parent: none
last-reviewed: 2026-12-03
---

# Architecture rules — finance-be

TypeScript and Nest.js back-end for the finance front-end at `../Finance`. It serves a REST API and an MCP server. The front works without it; the back-end adds saving data and running the calculation for clients that can reach it.

The code follows MVC inside Nest feature modules, and the Nest conventions wherever these rules say nothing.

## Map

One Nest app. Each feature is a module in `src/<feature>/`, such as `budgets`, `salary`, `sync` and `auth`.

| Unit | MVC role | Owns | May import |
|---|---|---|---|
| `src/<feature>/<feature>.controller.ts` | Controller | REST routes: take the request DTO, call one service method, return the response DTO | its own service, `dto/`, `src/common/` |
| `src/<feature>/<feature>.tools.ts` | Controller | MCP tools, same job as the controller | its own service, `dto/`, `src/common/` |
| `src/<feature>/<feature>.service.ts` | Model | Business rules | its own repository (abstract class), entity, errors, the services other modules export, `src/budgets/allocation/` |
| `src/<feature>/<feature>.repository.ts` | Model | Abstract class the service injects | its own entity |
| `src/<feature>/<feature>.pg-repository.ts` | Model | Postgres implementation through Prisma | its own repository and entity, `src/database/`, `@prisma/client` |
| `src/<feature>/<feature>.entity.ts` | Model | Plain types of the feature's data | nothing outside the module |
| `src/<feature>/<feature>.errors.ts` | Model | Error classes that extend `DomainError` | `src/common/` |
| `src/<feature>/dto/` | View | Request and response DTOs, with `class-validator` decorators | its own entity |
| `src/<feature>/<feature>.module.ts` | — | Wiring: providers, controllers, `exports` | anything in its module, other modules |
| `src/budgets/allocation/` | Model | The budget calculation, as pure functions | nothing outside itself |
| `src/common/` | — | Guards, the `@Public()` decorator, exception filter, interceptors, `DomainError` | `@sentry/nestjs` |
| `src/database/` | — | Prisma client provider and migrations | `@prisma/client`, `@prisma/adapter-pg` |
| `src/mcp/` | — | The MCP server: the `StreamableHttpTransport` and `McpStrategy` in `mcp.server.ts`, and `McpHttpController`, which mounts `POST /mcp` | `@rekog/mcp-nest`, `src/common/` |
| `src/oauth/` | MVC | OAuth discovery, public client registration, browser authorization and token exchange for `/mcp` | `src/auth/auth.service.ts`, `src/common/`; the Postgres repository uses `src/database/` |
| `src/email/` | Model | `EmailSender`, the abstract class other modules inject to send email, in `email.service.ts`; its SMTP version in `email.smtp-service.ts` | `src/common/`, `nodemailer` |
| `src/main.ts`, `src/app.module.ts`, `src/instrument.ts` | — | Bootstrap, root module, Sentry start | all |

Libraries: `@nestjs/core` 11 (Nest 12 ships only as ESM, which Jest and `ts-jest` do not run as set up here), `@nestjs/common`, `@nestjs/config` 4 (12 is ESM only, for the same reason), `class-validator`, `class-transformer`, `prisma` and `@prisma/client`, `argon2`, `@sentry/nestjs`, `nodemailer`, `@rekog/mcp-nest` 2.2.0 (pinned, since 2.0.0 to 2.2.0 shipped in four months) with its peer deps `@nestjs/microservices`, `zod` 4, `@modelcontextprotocol/server`, `@modelcontextprotocol/core` and `@modelcontextprotocol/node`, `jest`, `@nestjs/testing`, `testcontainers`, `eslint` with `typescript-eslint`, `dependency-cruiser`.

```mermaid
graph LR
  controller --> service
  tools --> service
  controller --> dto
  tools --> dto
  service --> repository
  service --> allocation
  service --> otherService["service of another module (exports)"]
  pgRepository --> repository
  pgRepository --> database
  database --> prisma["@prisma/client"]
```

## Rules

| ID | Rule | Enforced by | Status |
|---|---|---|---|
| AR-BND-01 | Code must live in a feature module or in the shared folders the map lists | dependency-cruiser, review | Active |
| AR-BND-02 | No back-end feature may become a step the front needs to work | review | Active |
| AR-DEP-01 | Controllers and tools must not import repositories or `@prisma/client` | dependency-cruiser | Active |
| AR-DEP-02 | Services must not import HTTP exceptions, `express` or request and response types | ESLint `no-restricted-imports` | Active |
| AR-DEP-03 | Repositories must not import services, controllers or tools | dependency-cruiser | Active |
| AR-DEP-04 | The import graph must have no cycles, and no code may use `forwardRef` | dependency-cruiser, ESLint `no-restricted-syntax` | Active |
| AR-DEP-05 | Only `*.pg-repository.ts` and `src/database/` may import `@prisma/client` | dependency-cruiser | Active |
| AR-DEP-06 | `src/budgets/allocation/` must import nothing outside itself | dependency-cruiser | Active |
| AR-DEP-07 | Only `src/instrument.ts`, `src/main.ts` and `src/common/` may import `@sentry/nestjs` | dependency-cruiser | Active |
| AR-API-01 | A module must use another module only through the service that module exports | dependency-cruiser, review | Active |
| AR-DAT-01 | Every repository method must take a `userId` and filter by it | review, integration test | Active |
| AR-DAT-02 | Sync must move the whole `AppState`; the last write wins | review | Active |
| AR-ERR-01 | Services must throw their own errors that extend `DomainError` | review | Active |
| AR-ERR-02 | Only `src/common/` and `src/main.ts` may use the `Logger` | ESLint `no-restricted-imports` | Active |
| AR-ERR-03 | Sentry must start only in `src/instrument.ts`, sending errors and logs | dependency-cruiser (AR-DEP-07), review | Active |
| AR-ERR-04 | The Sentry DSN must come from the environment, and Sentry must stay off without it | review | Active |
| AR-PAT-01 | Each controller and tool method must call one service method and hold no logic | review | Active |
| AR-PAT-02 | Services must inject repositories through an abstract class | review | Active |
| AR-PAT-03 | No code outside tests may create an `@Injectable()` class with `new` | ESLint `no-restricted-syntax`, review | Active |
| AR-PAT-04 | A repository must declare only the methods its own service uses | review | Active |
| AR-PAT-05 | `src/budgets/allocation/` must hold only pure functions | AR-DEP-06, review | Active |
| AR-PAT-06 | Every route and tool must require login, except those marked `@Public()` | review, integration test | Active |
| AR-PAT-07 | Passwords must be stored only as `argon2` hashes; sessions as tokens in Postgres | review | Active |
| AR-PAT-08 | The MCP server must run over streamable HTTP inside the same Nest app | review | Active |
| AR-PAT-09 | The back-end must act as the OAuth 2.1 server for MCP clients | review, integration test | Active |
| AR-PAT-10 | Functions and files must stay within the Clean Code limits | ESLint | Active |
| AR-PAT-11 | Every request DTO must be validated by the global `ValidationPipe` | review | Active |
| AR-PAT-12 | The MCP route must mount through `McpHttpControllerFor` so the global `AuthGuard` runs | e2e test, review | Active |
| AR-NAM-01 | Each file must be named `<feature>.<kind>.ts`, with DTOs in `dto/` | review | Active |
| AR-TST-01 | Unit tests must sit beside the file as `*.spec.ts`; e2e tests in `test/` | Jest config, review | Active |
| AR-TST-02 | Each layer must test itself with the fakes listed for it | review | Active |
| AR-TST-03 | The back-end and front calculations must pass the same JSON cases | `scripts/compare-fixtures`, Jest | Active |

### AR-BND-01 — Feature modules

- **Rule:** Code must live in a feature module `src/<feature>/`, or in `src/common/`, `src/database/`, `src/main.ts`, `src/app.module.ts` or `src/instrument.ts`.
- **Why:** MVC inside Nest feature modules: the module is the unit of DI, and `nest g resource` generates this shape.
- **Applies to:** `src/**`
- **Evidence:** no code yet.
- **Exceptions:** None.
- **Enforced by:** dependency-cruiser rule that flags files outside these paths (`ar-bnd-01` and `ar-bnd-01-orphan` in `.dependency-cruiser.js`); review.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-BND-02 — The front works without the back-end

- **Rule:** No back-end endpoint or tool may become the only way to do something the front at `../Finance` needs; the back-end only adds saving and calculation.
- **Why:** The front must work alone. The back-end is an extra for people who can reach it.
- **Applies to:** `src/**/*.controller.ts`, `src/**/*.tools.ts`, and front code that calls them.
- **Evidence:** no code yet. The front keeps its own calculation in `../Finance/src/domain/budgets/allocateBudgets.ts` and stores data in IndexedDB with Dexie (`../Finance/AGENTS.md`, line 13).
- **Exceptions:** None.
- **Enforced by:** review. No tool can tell which flows the front needs.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-DEP-01 — Controllers do not reach data

- **Rule:** `*.controller.ts` and `*.tools.ts` must not import `*.repository.ts`, `*.pg-repository.ts`, `src/database/` or `@prisma/client`.
- **Why:** Controllers only translate the request; the service owns the rules and the data access (SRP).
- **Applies to:** `src/**/*.controller.ts`, `src/**/*.tools.ts`
- **Evidence:** no code yet.
- **Exceptions:** None.
- **Enforced by:** dependency-cruiser `forbidden` rule, `.dependency-cruiser.js`.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-DEP-02 — Services know no transport

- **Rule:** `*.service.ts` must not import `HttpException` or its subclasses, `Req`, `Res`, `Request` or `Response` from `@nestjs/common`, or anything from `express`.
- **Why:** The same service serves REST and MCP, so it must not know HTTP.
- **Applies to:** `src/**/*.service.ts`
- **Evidence:** no code yet.
- **Exceptions:** None.
- **Enforced by:** ESLint `no-restricted-imports` with `importNames`, in an override for `src/**/*.service.ts` in `eslint.config.mjs`.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-DEP-03 — Repositories look down only

- **Rule:** `*.repository.ts` and `*.pg-repository.ts` must not import `*.service.ts`, `*.controller.ts` or `*.tools.ts`.
- **Why:** Dependencies point one way: controller to service to repository to database.
- **Applies to:** `src/**/*.repository.ts`, `src/**/*.pg-repository.ts`
- **Evidence:** no code yet.
- **Exceptions:** None.
- **Enforced by:** dependency-cruiser `forbidden` rule, `.dependency-cruiser.js`.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-DEP-04 — No cycles

- **Rule:** The import graph of `src/` must have no cycles, and no code may call `forwardRef`.
- **Why:** A cycle between modules means two modules own one job; `forwardRef` hides it instead of fixing it.
- **Applies to:** `src/**`
- **Evidence:** no code yet.
- **Exceptions:** None.
- **Enforced by:** dependency-cruiser `circular` rule `ar-dep-04`, `.dependency-cruiser.js`; ESLint `no-restricted-syntax` on calls to `forwardRef`, `eslint.config.mjs`.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-DEP-05 — Prisma only in the Postgres repositories

- **Rule:** Only `*.pg-repository.ts` and `src/database/` may import `@prisma/client`.
- **Why:** The database is PostgreSQL through Prisma; keeping it in one kind of file lets services test with fakes. Prisma was picked over TypeORM because TypeORM entities would import the ORM.
- **Applies to:** `src/**`
- **Evidence:** no code yet.
- **Exceptions:** None.
- **Enforced by:** dependency-cruiser `forbidden` rule, `.dependency-cruiser.js`. Prisma 7 needs the driver adapter `@prisma/adapter-pg`, so the rule covers it too, and `src/database/prisma.service.ts` builds the client with it.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-DEP-06 — The calculation imports nothing

- **Rule:** Files in `src/budgets/allocation/` must import nothing outside `src/budgets/allocation/`, including `@nestjs/*`, `@prisma/client` and `@sentry/nestjs`.
- **Why:** The calculation must match the front's `allocateBudgets.ts` and run in tests without starting Nest.
- **Applies to:** `src/budgets/allocation/**`
- **Evidence:** `allocate-budgets.ts`, `plan-checks.ts`, `money.ts` and `allocation.types.ts` in `src/budgets/allocation/` import only each other.
- **Exceptions:** `*.spec.ts` files, which read the JSON cases in `test/fixtures/allocation/` with `node:fs` and `node:path` (AR-TST-03).
- **Enforced by:** dependency-cruiser `forbidden` rule, `.dependency-cruiser.js`.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-DEP-07 — Sentry only at the edge

- **Rule:** Only `src/instrument.ts`, `src/main.ts` and `src/common/` may import `@sentry/nestjs`.
- **Why:** Errors and logs reach Sentry from one place, the edge (AR-ERR-02).
- **Applies to:** `src/**`
- **Evidence:** no code yet.
- **Exceptions:** None.
- **Enforced by:** dependency-cruiser `forbidden` rule, `.dependency-cruiser.js`.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-API-01 — Modules talk through exported services

- **Rule:** Code in `src/<a>/` must import from `src/<b>/` only `<b>.module.ts` and `<b>.service.ts`, and module `<b>` must list that service in its `exports`.
- **Why:** Each module owns its tables; another module's repository is off limits (SRP at module level).
- **Applies to:** `src/<feature>/**`
- **Evidence:** `src/allocations/allocations.service.ts` imports `AppStateService` from `src/app-state/app-state.service.ts`, and `AllocationsModule` imports `AppStateModule`, which exports it.
- **Exceptions:** Any module may import `src/budgets/allocation/`, `src/common/` and `src/database/`. `*.spec.ts` files may import another module's `*.entity.ts` and `*.errors.ts`, so a fake of that module's service can build its data and throw its errors (added 2026-12-02, BOS-239).
- **Enforced by:** dependency-cruiser `forbidden` rule with path groups, `.dependency-cruiser.js`; review for the `exports` list.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-DAT-01 — Every query is scoped to its user

- **Rule:** Every table with user data must have a `user_id` column, and every repository method must take a `userId` and filter by it.
- **Why:** A logged-in user must never read or write another user's data.
- **Applies to:** `src/**/*.repository.ts`, `src/**/*.pg-repository.ts`, `prisma/schema.prisma`, migrations.
- **Evidence:** no code yet.
- **Exceptions:** The users, sessions and email tokens repositories in `src/auth/`, which look up by email or token hash during sign-up, confirm and login, before the caller is known. OAuth client registrations are public and not user-owned. The OAuth repository looks up a client by ID, consumes a code by hash, or resolves a token hash with its resource and expiry before the user is known. Codes and tokens carry the issuing user’s ID; MCP tools still query only that user’s data.
- **Enforced by:** review; an integration test where user B cannot read user A's rows.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-DAT-02 — Whole `AppState`, last write wins

- **Rule:** Sync between front and back-end must send the whole `AppState` (`../Finance/docs/data-schema.md`), and the last write must win.
- **Why:** It is the contract the front already uses between tabs, and it needs no field-level merge.
- **Applies to:** `src/sync/**`
- **Evidence:** no code yet. The front stores the `AppState` in IndexedDB (`../Finance/docs/data-schema.md`, section IndexedDB) and states the sync rule in `../Finance/AGENTS.md`, line 13.
- **Exceptions:** None.
- **Enforced by:** review.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-ERR-01 — Domain errors, mapped at the edge

- **Rule:** Services must throw error classes that extend `DomainError` from `src/common/`, declared in `<feature>.errors.ts`; a global exception filter in `src/common/` maps them to HTTP status codes, and `*.tools.ts` maps them to MCP tool errors.
- **Why:** Each entry point translates errors its own way, and the service stays free of transport details.
- **Applies to:** `src/**/*.service.ts`, `src/**/*.errors.ts`, `src/common/**`, `src/**/*.tools.ts`
- **Evidence:** `src/auth/auth.errors.ts` extends `DomainError` from `src/common/domain-error.ts`; `src/app-state/app-state.errors.ts` does the same; `AllExceptionsFilter` maps its kind to 400, 401, 403, 404 or 409; `runTool` in `src/common/tool-result.ts` turns it into a tool result with `isError: true` for every `*.tools.ts`.
- **Exceptions:** None.
- **Enforced by:** review. AR-DEP-02 blocks the HTTP exceptions in services.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-ERR-02 — Only the edge logs

- **Rule:** Only the exception filter and interceptors in `src/common/` and `src/main.ts` may import `Logger`; services, repositories and `src/budgets/allocation/` must not.
- **Why:** Each error becomes one log line where it arrives, not one per layer.
- **Applies to:** `src/**`
- **Evidence:** `AllExceptionsFilter` in `src/common/all-exceptions.filter.ts` logs each `HttpException` once; Nest's `BaseExceptionFilter` logs other errors once.
- **Exceptions:** None.
- **Enforced by:** ESLint `no-restricted-imports` with `importNames: ["Logger"]` for `@nestjs/common`, in an override for every file outside `src/common/` and `src/main.ts`, `eslint.config.mjs`.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-ERR-03 — Sentry gets errors and logs

- **Rule:** Sentry must start only in `src/instrument.ts`, imported first in `src/main.ts`, so the Nest `Logger` output and the errors from the global filter both reach Sentry.
- **Why:** The app has no other place to keep logs.
- **Applies to:** `src/instrument.ts`, `src/main.ts`, `src/common/**`
- **Evidence:** `src/instrument.ts`; `SentryLogger` in `src/common/sentry-logger.ts`, passed as `logger` in `src/main.ts`, sends Nest `Logger` calls to Sentry Logs; `AllExceptionsFilter` in `src/common/all-exceptions.filter.ts` sends errors through `@SentryExceptionCaptured()`. `@sentry/nestjs` 11 has no option to turn logs on: they flow once `init` runs.
- **Exceptions:** None.
- **Enforced by:** AR-DEP-07 for the imports; review for the start-up order. Read the `@sentry/nestjs` docs for the installed version before writing the config, since option names change between versions.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-ERR-04 — DSN from the environment

- **Rule:** The Sentry DSN must come from the `SENTRY_DSN` environment variable, read from `process.env` in `src/instrument.ts`, since it runs before `@nestjs/config` loads `.env`; `validateEnv` also lists it. Sentry must not start when the variable is empty or blank, as in tests.
- **Why:** No secret in code, and tests send nothing to Sentry.
- **Applies to:** `src/instrument.ts`, `src/**/*.ts`
- **Evidence:** `initSentry` in `src/instrument.ts`.
- **Exceptions:** None.
- **Enforced by:** review; unit test in `src/instrument.spec.ts`.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-PAT-01 — Thin controllers

- **Rule:** Each method of `*.controller.ts` and `*.tools.ts` must call one service method and return its result, or map it to the response DTO, with no `if`, loop or data access.
- **Why:** The rules sit in one place, the service, which REST and MCP use the same way (SRP).
- **Applies to:** `src/**/*.controller.ts`, `src/**/*.tools.ts`
- **Evidence:** no code yet.
- **Exceptions:** None.
- **Enforced by:** review. A lint rule could ban `IfStatement` and loops in these files, but not a second service call.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-PAT-02 — Repositories behind an abstract class

- **Rule:** Each service must inject its repository through an abstract class in `<feature>.repository.ts`, used as the Nest token and bound in the module with `{ provide: <Feature>Repository, useClass: Pg<Feature>Repository }`.
- **Why:** Abstract classes are how Nest injects by interface (DIP), and they let tests pass fakes with no mocks.
- **Applies to:** `src/**/*.service.ts`, `src/**/*.repository.ts`, `src/**/*.module.ts`
- **Evidence:** no code yet.
- **Exceptions:** None.
- **Enforced by:** review.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-PAT-03 — No `new` for providers

- **Rule:** No code outside `*.spec.ts` and `test/` may create a class marked `@Injectable()` with `new`.
- **Why:** Every dependency goes through the Nest container, so it can be swapped.
- **Applies to:** `src/**`
- **Evidence:** no code yet.
- **Exceptions:** None.
- **Enforced by:** review. ESLint `no-restricted-syntax` can flag `new` on names that end in `Service`, `Repository` or `Guard`, `eslint.config.mjs`.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-PAT-04 — Small repositories

- **Rule:** Each abstract class in `*.repository.ts` must declare only the methods its own module's service calls, and no repository may extend a generic base such as `BaseRepository<T>`.
- **Why:** A method no one uses is surface to test and a way to leak data past AR-DAT-01 (ISP).
- **Applies to:** `src/**/*.repository.ts`
- **Evidence:** no code yet.
- **Exceptions:** None.
- **Enforced by:** review; `ts-prune` or `knip` can flag unused methods.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-PAT-05 — Pure calculation

- **Rule:** `src/budgets/allocation/` must hold only pure functions: no classes marked `@Injectable()`, no I/O, no clock or random values; `budgets.service.ts` calls them.
- **Why:** It matches the front's `allocateBudgets.ts` and runs against the JSON cases without Nest (AR-TST-03).
- **Applies to:** `src/budgets/allocation/**`
- **Evidence:** `allocateBudgets` in `src/budgets/allocation/allocate-budgets.ts` and its helpers in `plan-checks.ts` and `money.ts` are plain functions with no class, I/O, clock or random value. `budgets.service.ts` does not exist yet.
- **Exceptions:** None.
- **Enforced by:** AR-DEP-06 for the imports; review for purity.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-PAT-06 — Login required by default

- **Rule:** A global auth Guard in `src/common/` must require login for every route and MCP tool, and routes without login must carry the `@Public()` decorator.
- **Why:** The API and the MCP must run only for a logged-in user, so nobody reads another person's private data.
- **Applies to:** `src/**/*.controller.ts`, `src/**/*.tools.ts`, `src/common/**`
- **Evidence:** `AuthGuard` in `src/common/auth.guard.ts`, registered as `APP_GUARD` in `AppModule`; `/health`, sign-up, confirm and login carry `@Public()`. `test/auth.e2e-spec.ts` checks `401` with no token and with an expired one.
- **Exceptions:** Routes marked `@Public()`, such as `/health` and login.
- **Enforced by:** review; an e2e test that calls every route and tool with no token and expects a refusal, except the `@Public()` ones.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-PAT-07 — Own login with `argon2`

- **Rule:** The back-end must store passwords only as `argon2` hashes and keep sessions as tokens in Postgres.
- **Why:** The back-end confirms identity itself, with email and password.
- **Applies to:** `src/auth/**`
- **Evidence:** `AuthService` hashes passwords with `argon2` and stores the SHA-256 of session and confirm tokens in the `sessions` and `email_tokens` tables.
- **Exceptions:** None.
- **Enforced by:** review.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-PAT-08 — MCP over streamable HTTP

- **Rule:** The MCP server must run over streamable HTTP, mounted in the same Nest app as the REST API.
- **Why:** One process, one login, and the MCP works from outside the owner's machine.
- **Applies to:** `src/**/*.tools.ts`, `src/mcp/**`, `src/app.module.ts`, `src/main.ts`
- **Evidence:** `src/mcp/mcp.server.ts` declares one stateless `StreamableHttpTransport` and the `McpStrategy`; `startMcpServer` connects it as a microservice before `listen` in `src/main.ts`. `McpHttpController` in `src/mcp/mcp.controller.ts` serves `POST /mcp`. Tools sit in `src/app-state/app-state.tools.ts` and `src/allocations/allocations.tools.ts`.
- **Exceptions:** None.
- **Enforced by:** review.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-PAT-09 — OAuth 2.1 server for MCP

- **Rule:** The back-end is the authorization server for MCP clients. Only OAuth access tokens issued for the canonical `/mcp` resource can call tools; REST keeps its own session tokens.
- **Why:** Clients discover and open browser login without copying credentials or a session token into their configuration.
- **Applies to:** `src/oauth/`, `src/common/auth.guard.ts`, `src/mcp/mcp.controller.ts`, `src/auth/auth.service.ts`.
- **Evidence:** `OAuthModule` serves resource and server metadata, dynamic registration, authorization code with PKCE S256 and the token endpoint. `@McpResource()` selects the access-token verifier. Codes and tokens are opaque and only their hashes are stored.
- **Exceptions:** None.
- **Enforced by:** `test/oauth.e2e-spec.ts` and `test/mcp.e2e-spec.ts` cover the exchange, audience and session checks, expiry, and isolation between users.
- **Status:** Active
- **Decided:** Reactivated 2026-12-03, by the owner (BOS-214).

### AR-PAT-10 — Clean Code limits

- **Rule:** Code in `src/` must stay within these ESLint limits, all as errors: `max-lines-per-function` 30, `max-params` 3 (constructors exempt, since they take DI), `complexity` 8, `max-depth` 3, `max-lines` 200 per file, and `@typescript-eslint/no-explicit-any`.
- **Why:** Small functions and files with few inputs read as one idea and test alone.
- **Applies to:** `src/**/*.ts`
- **Evidence:** `pnpm lint` passes on all of `src/`. `src/budgets/allocation/` splits the front's 40-line `allocateBudgets` into helpers to stay within the limits.
- **Exceptions:** `*.spec.ts` and `test/**` for `max-lines-per-function` and `max-lines`.
- **Enforced by:** ESLint, `eslint.config.mjs`. `max-params` is a `no-restricted-syntax` selector on functions with more than 3 parameters that skips constructors, since `@typescript-eslint/max-params` has no option to exempt them.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-PAT-11 — Validated DTOs

- **Rule:** Every request DTO in `dto/` must be a class with `class-validator` decorators, validated by a global `ValidationPipe` with `whitelist` and `forbidNonWhitelisted`, set by `configureApp` in `src/common/configure-app.ts`, which `src/main.ts` and the e2e tests call.
- **Why:** Nest's default way to reject bad input before it reaches a service.
- **Applies to:** `src/**/dto/**`, `src/common/configure-app.ts`, `src/main.ts`
- **Evidence:** `src/common/configure-app.ts` builds the pipe, which answers 400 instead of 500 when a body nests too deeply for `class-transformer` or `class-validator`; `src/common/configure-app.spec.ts` checks it rejects an undeclared property and a too-deep body.
- **Exceptions:** None.
- **Enforced by:** review.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-PAT-12 — MCP route behind the auth guard

- **Rule:** The MCP HTTP route must be a Nest controller that extends `McpHttpControllerFor(mcpTransport)`, so the global `AuthGuard` runs before any tool; the transport must not mount its own route.
- **Why:** The transport's own route sits outside the Nest pipeline, so no guard runs and every tool would answer with no login (BOS-238 spike: no token, `200`). Behind the controller, no token and a bad token answer `401`.
- **Applies to:** `src/mcp/**`, `src/main.ts`
- **Evidence:** `McpHttpController` in `src/mcp/mcp.controller.ts`; reading `mcpTransport.httpHandlers` there turns off the self-mount.
- **Exceptions:** None.
- **Enforced by:** `test/mcp.e2e-spec.ts`, which calls `tools/call` with no token and with a bad token and expects `401`; review.
- **Status:** Active
- **Decided:** 2026-12-02, by the owner (BOS-238, BOS-239).

### AR-NAM-01 — Nest file names

- **Rule:** Each file in a feature module must be named `<feature>.<kind>.ts` in kebab-case, with kind one of `module`, `controller`, `tools`, `service`, `repository`, `pg-repository`, `entity` or `errors`; DTOs go in `dto/<name>.dto.ts`.
- **Why:** The Nest CLI names files this way, and the dependency-cruiser rules match on these suffixes.
- **Applies to:** `src/<feature>/**`
- **Evidence:** no code yet.
- **Exceptions:** `src/budgets/allocation/`, which holds plain function files. A module with more than one table names each repository after its table: `<table>.repository.ts` and `<table>.pg-repository.ts`, as in `src/auth/`. `src/email/` keeps the abstract class `EmailSender` in `email.service.ts`, so other modules may import it under AR-API-01, and its SMTP version in `email.smtp-service.ts`, named like a `pg-repository`. `src/mcp/mcp.server.ts` holds the transport, the strategy and `startMcpServer`, which `main.ts` calls: plain objects and a function, not a Nest provider.
- **Enforced by:** review.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-TST-01 — Where tests sit

- **Rule:** Unit tests of `<file>.ts` must sit beside it as `<file>.spec.ts`, and e2e tests must sit in `test/<feature>.e2e-spec.ts`.
- **Why:** It is what `nest new` generates and where the Nest Jest config looks.
- **Applies to:** `src/**/*.spec.ts`, `test/**`
- **Evidence:** no code yet.
- **Exceptions:** None.
- **Enforced by:** Jest `testRegex` in `package.json` and `test/jest-e2e.json`; review.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-TST-02 — Each layer tests itself

- **Rule:** Tests of `src/budgets/allocation/` must be pure and use the JSON cases; service tests must use an in-memory fake that extends the repository's abstract class; `*.pg-repository.ts` tests must use a real Postgres through `testcontainers`; controller and tools tests must use a fake service through `Test.createTestingModule`; e2e tests must start the whole `AppModule` with `testcontainers`.
- **Why:** Each layer tests itself, and only repositories and e2e pay for starting a database.
- **Applies to:** `src/**/*.spec.ts`, `test/**`
- **Evidence:** no code yet.
- **Exceptions:** None.
- **Enforced by:** review.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

### AR-TST-03 — Same cases for both calculations

- **Rule:** The calculation in `src/budgets/allocation/` and the front's in `../Finance/src/domain/budgets/` must pass the same JSON cases, kept in `test/fixtures/allocation/` and compared with `../Finance/samples/` by a script that fails when they differ.
- **Why:** The front must calculate without the back-end, so the rule exists twice; shared cases show when the two drift.
- **Applies to:** `test/fixtures/allocation/**`, `../Finance/samples/**`
- **Evidence:** six cases in `test/fixtures/allocation/`: one for each `app-state-*.json` sample in `../Finance/samples/` and one for each example in `../Finance/docs/budget-domain-model.md`. `allocate-budgets.spec.ts` runs them all; `pnpm compare-fixtures` (`scripts/compare-fixtures.ts`) checks the sample-sourced inputs. `samples/legacy-cli-export.json` has no case, since legacy import is out of scope.
- **Exceptions:** None.
- **Enforced by:** `scripts/compare-fixtures` in the pre-commit hook, where both repos sit side by side; a Jest spec in `src/budgets/allocation/` that runs every fixture. The expected results come from running the front's `allocateBudgets` on each case.
- **Status:** Active
- **Decided:** 2026-12-01, by the owner.

## Open questions

- Should `../Finance/src/domain/budgets/` become a shared git package, like `bosi-design-system`, so both sides import one calculation and AR-TST-03 goes away? Not now, per the owner on 2026-12-01. — the owner.
- Write and run the planned configs (`.dependency-cruiser.js`, `eslint.config.mjs`, Jest, `scripts/compare-fixtures`, `src/instrument.ts`) in the commit that creates the Nest project, and list each breach as an exception or as work. — the owner. Partly answered on 2026-12-01 by BOS-229: `.dependency-cruiser.js`, `eslint.config.mjs` and the Jest configs exist and pass on the code BOS-229 writes, with no breach. `scripts/compare-fixtures` done by BOS-231; `src/instrument.ts` done by BOS-230.
