# Pathwright

AI-native program and project planning platform: generate a complete plan from a goal, keep it accurate as signals
(risks, scope, dependencies) arrive. This repository is the **base project**: a working local dev setup, a Cucumber
skeleton with a happy-path feature, OpenAPI contracts, and minimal AWS CDK.

It is a testing/exploration application: simple and cost-conscious on purpose (no HA, DR or multi-region).
Pathwright is the system of record in v1 (no Jira/ADO sync).

**Specs** (source of truth): `project-vision.md`, `pathwright-architecture.md`, `pathwright-solution-architecture.md`,
`base-project-decisions.md` (highest priority when they conflict).

## Prerequisites

- Node.js **>= 20.12** (see `.nvmrc`) and npm 10+
- Docker (for DynamoDB Local)
- Optional: AWS credentials + CDK (only to deploy), an xAI API key (only for `AI_PROVIDER=grok`)

## Quick start

```bash
git clone <your-repo-url> pathwright && cd pathwright   # or use this folder
npm install                      # installs all workspaces (commit the generated package-lock.json)
cp .env.example .env             # defaults work for local dev
docker-compose up -d             # DynamoDB Local on :8000
npm run seed                     # creates the table + demo tenant, program, plan, work items, risks
npm run dev                      # API on :4000, Next.js on :3000
```

Open http://localhost:3000/login, sign in as `pm@pathwright.dev`. In local auth mode the 6-digit code is pre-filled in the
form (and printed in the API log). Then open **Plans**, or **Generate a plan** from a goal.

Run the happy-path BDD scenario (no Docker needed, uses the in-memory store):

```bash
npm run test:bdd
```

## Environment variables

Copy `.env.example` to `.env`. The web app also reads the root `.env`.

| Variable | Default | Purpose |
|---|---|---|
| `AWS_REGION` | `us-east-1` | AWS region |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | empty | Real AWS only. Dummy credentials are used automatically with DynamoDB Local |
| `COGNITO_USER_POOL_ID` / `COGNITO_CLIENT_ID` | empty | Only when `AUTH_MODE=cognito` |
| `DYNAMODB_ENDPOINT` | `http://localhost:8000` | DynamoDB Local. **Empty = in-memory store** (no persistence) |
| `DYNAMODB_TABLE_PREFIX` | `pathwright-dev` | Table is `<prefix>-main` |
| `GROK_API_KEY` | empty | xAI key, used when `AI_PROVIDER=grok` |
| `NODE_ENV` | `development` | `production` disables dev-only conveniences (e.g. `devCode`) |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3000` | Browser-facing base URL. Next proxies `/api/*` to the backend |

Additions beyond the required minimum (all optional): `AUTH_MODE` (`local`|`cognito`), `LOCAL_AUTH_SECRET`,
`AI_PROVIDER` (`placeholder`|`grok`), `GROK_MODEL`, `GROK_BASE_URL`, `API_PORT` (4000), `API_INTERNAL_URL`
(`http://localhost:4000`), `INTERNAL_API_TOKEN`, `LOG_LEVEL`, `STORE` (`memory`|`dynamodb`, normally inferred).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | API (`tsx watch`) + Next.js together; `dev:api` / `dev:web` run them separately |
| `npm run db:create` | Create the DynamoDB table (the API and seed also do this against DynamoDB Local) |
| `npm run seed` | Seed demo data (idempotent) |
| `npm run test:bdd` | Cucumber scenarios (primary verification) |
| `npm test` | Vitest, pure domain logic only (schedule math, placeholder plan generator) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run openapi` | Regenerate `openapi/*.yaml|json` from `packages/shared/src/contracts.ts` |
| `npm run test:all` | lint + Vitest + Cucumber (what CI runs) |

BDD against DynamoDB Local instead of memory: `docker-compose up -d && BDD_STORE=dynamodb npm run test:bdd`
(uses a fresh timestamped table per scenario).

## Layout

```
apps/web/            Next.js 15 (App Router, RSC + light client state): login, plan list, generate plan, plan detail
services/
  identity/          tenants, users, memberships, magic-link auth (local or Cognito)
  program/ plan/ work-item/ risk/ notification/
  ai-orchestrator/   AiOrchestrator interface impls: placeholder (default) and Grok; placeholder prompts only
  gateway/           composition root: one router, local node:http server (server.ts), Lambda entry (lambda.ts)
packages/shared/     types, standard error shape, JSON logger, validation, events, store ports (Memory/Dynamo), auth, contracts
features/            Gherkin feature files
step-definitions/    thin Cucumber steps + world (call the same router HTTP/Lambda use)
openapi/             generated OpenAPI 3 specs, one per service (YAML + JSON)
infrastructure/      minimal AWS CDK (DynamoDB on-demand, Cognito, one Lambda + HTTP API)
scripts/             seed, create-tables, generate-openapi
docs/events.md       published events + the intended EventBridge rules
```

## How it fits together

- **Synchronous commands/queries**, REST per the OpenAPI contracts. **Events** only for reactions: `LocalEventBus`
  logs, records and dispatches in-process. Example: raising a high-severity risk publishes `RiskRaised`; the AI Orchestrator
  reacts and publishes `PlanAdjustmentProposed`; the Notification service alerts PMs. See `docs/events.md`.
- **Multi-tenancy**: every request needs `Authorization: Bearer <token>` and `X-Tenant-Id`. The caller's membership and role
  are checked on each request; all tenant data lives under partition key `TENANT#<id>`, so cross-tenant reads are impossible by construction.
- **Errors** always use `{ "code", "message", "details" }`. **Logs** are one JSON object per line (requests, events).
- **Storage**: one DynamoDB table (`pk`/`sk`, on-demand). Children are looked up by prefix and filtered by `planId`; add a GSI if volume ever demands it.
- **Auth**: `AUTH_MODE=local` signs Cognito-shaped JWTs locally and issues a 6-digit magic code (shown in the login form in dev).
  `AUTH_MODE=cognito` uses Cognito passwordless email OTP (`USER_AUTH` flow) and verifies ID tokens with `aws-jwt-verify`.
  Users and tenant memberships are provisioned by the seed script / `identityService.provisionTenant`; self-service signup is out of scope.
- **AI Orchestrator**: interface in `packages/shared/src/ai.ts`. `AI_PROVIDER=placeholder` (default) returns a deterministic template plan
  (5 phases, milestones, work items, suggested risks) with no network. `grok` calls xAI and falls back to the placeholder on any failure.
  Prompts in `services/ai-orchestrator/src/prompts.ts` are placeholders. Internal endpoints (`/internal/ai/*`) require `X-Internal-Token`.

### Deviations from the markdown contracts

The following were added because the happy path needs them (also marked `ADDED` in `contracts.ts` / OpenAPI):
`POST /plans/generate` (AI generate + persist), `GET /plans` (plan list), and `PATCH /plans/{id}/dependencies/{depId}`
(to publish `DependencyStatusChanged`). The AI endpoint returns a `PlanDraft` without ids; ids are assigned when services persist it.
Not built yet: accept/reject adjustment endpoints (`PlanAdjusted` is defined but unpublished), WebSocket/live updates, chat UI, program roll-ups.

## Deploying (optional, minimal)

```bash
cd infrastructure && npx cdk synth    # review first; deployment automation is intentionally out of scope
```
Creates a DynamoDB table (on-demand), a Cognito user pool, one Lambda running the whole API, and an HTTP API.
No EventBridge, WAF, domains or pipelines.

## Troubleshooting

- `Cannot reach the Pathwright API`: start the API (`npm run dev:api`) and check `API_INTERNAL_URL`.
- Seed says it needs a persistent store: set `DYNAMODB_ENDPOINT` in `.env` and run `docker-compose up -d`.
- Data vanished after restart: you are on the in-memory store (empty `DYNAMODB_ENDPOINT`).
