# Pathwright: Base Project Decisions

**Status:** Locked for initial generation  
**Date:** December 2026  
**Purpose:** Explicit decisions so AI can generate a coherent base project

## High-Priority Decisions

- **Repository:** Monorepo
- **Database:** DynamoDB (on-demand capacity)
- **Auth:** Amazon Cognito (magic link / email)
- **Runtime:** Node 20 + Next.js 15 + TypeScript
- **Local development:** docker-compose + working local setup
- **Initial deliverable:** Working local dev setup + Cucumber skeleton + one happy-path feature
- **Environment variables:** Explicitly listed and documented

## Confirmed Technical Choices

### Frontend State
- Start with React Server Components + light client state (`useState`, context, or URL state).
- Introduce Zustand later only if the plan canvas or live updates become painful.

### Logging & Errors
- Structured JSON logging.
- Standard error response shape (already defined in solution architecture).

### Seed Data
- Include a seed script that creates one tenant, one program, one plan, sample work items, and at least one risk.

### API Contracts
- Generate real OpenAPI YAML/JSON files for public services.
- Markdown contracts remain the human-readable source; OpenAPI files are generated from them.

### Testing Strategy
- **Primary:** Cucumber / Gherkin (BDD). These are the main way both humans and AI verify behavior.
- **Secondary:** Vitest for unit tests, used only for non-trivial pure domain logic.
- Do not aim for high unit-test coverage.
- BDD scenarios + contract stability are the main safety net.
- Rationale: AI will generate more code than can be manually reviewed. Observable behavior tests give better confidence than exhaustive unit tests.

### README
- Detailed README covering prerequisites, environment variables, `docker-compose up`, seeding, running Cucumber, project structure, and basic commands.

### Events
- Document intended EventBridge rules in the architecture.
- Implement event publishing first.
- Do not generate full EventBridge infrastructure in the base project.

### AI Orchestrator
- Clear service interface.
- Simple placeholder prompt(s) only.
- Defer detailed, production-quality prompt templates.

### CI
- Basic GitHub Actions CI on pull requests: lint + Vitest + Cucumber.
- Leave deployment automation for later.

### Infrastructure as Code
- AWS CDK (TypeScript), kept minimal.
- Focus on core resources needed for local/dev parity where practical.

## Monorepo Layout (Suggested)

```
/
├── apps/
│   └── web/                 # Next.js 15 frontend
├── services/
│   ├── identity/
│   ├── program/
│   ├── plan/
│   ├── work-item/
│   ├── risk/
│   ├── ai-orchestrator/
│   └── notification/
├── packages/
│   └── shared/              # Shared types, error shapes, event schemas
├── features/                # Cucumber feature files
├── step-definitions/
├── infrastructure/          # AWS CDK
├── docker-compose.yml
├── openapi/                 # Generated OpenAPI specs
└── README.md
```

## Required Environment Variables (Minimum)

```bash
# AWS
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=

# Cognito
COGNITO_USER_POOL_ID=
COGNITO_CLIENT_ID=

# DynamoDB (local or AWS)
DYNAMODB_ENDPOINT=          # e.g. http://localhost:8000 for local
DYNAMODB_TABLE_PREFIX=pathwright-dev

# AI
GROK_API_KEY=

# App
NODE_ENV=development
NEXT_PUBLIC_API_URL=http://localhost:3000
```

## Happy-Path Feature to Generate First

```gherkin
Feature: Create a plan from a goal

  Scenario: Project manager generates a plan
    Given I am an authenticated project manager in a tenant
    When I submit a goal and basic constraints
    Then a plan is created with phases and milestones
    And the plan is visible in the plan list
```

## Out of Scope for Base Project

- Full EventBridge rules and targets
- Production-grade AI prompts
- Deployment pipelines
- High-availability or multi-region setup
- External tool integrations (Jira, ADO, etc.)
- Comprehensive unit test coverage

---

*These decisions are the source of truth for the initial codebase generation.*
