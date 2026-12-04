# Pathwright: Workflow & Architecture

**Status:** Draft  
**Date:** December 2026  
**Related:** Pathwright Project Vision

## Overview

Pathwright is an AI-native program and project planning platform. Users create plans through a hybrid interface (guided form + chat). The system generates full plans, keeps them accurate automatically as signals change, and provides live collaborative visibility. In v1, Pathwright is the system of record — no external tool sync.

**Project Context**
- This is a **testing / exploration application**.
- It is being used to explore modern software development practices (serverless, AI-native UX, live collaboration, etc.).
- Cost is a primary constraint. Prefer simple, cost-effective solutions over highly available or over-engineered ones.
- Security should be solid for a standard SaaS (encryption, auth, tenant isolation) but we do not need Disaster Recovery, multi-region, or >99% uptime SLAs.
- Users should be able to use AI **heavily** — plan generation, continuous adjustments, chat, summaries, and risk suggestions should feel abundant rather than rationed.

**Core Technical Choices**
- Frontend: Next.js + React + TypeScript
- Cloud: AWS (serverless-first where practical, cost-conscious)
- AI: Grok (xAI)
- CI/CD: GitHub Actions
- Auth (v1): Email/password + magic link
- Realtime: Live / collaborative updates
- System of record: Pathwright (no Jira/ADO sync in v1)

## High-Level Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   Next.js App   │────▶│  API Gateway /   │────▶│   Lambda /      │
│  (React + TS)   │     │  AppSync         │     │   Services      │
│                 │◀────│  (WebSockets)    │◀────│                 │
└─────────────────┘     └──────────────────┘     └────────┬────────┘
                                                           │
                        ┌──────────────────┐              │
                        │   Grok (xAI)     │◀─────────────┤
                        │   API            │              │
                        └──────────────────┘              │
                                                           │
                        ┌──────────────────┐              │
                        │  DynamoDB /      │◀─────────────┘
                        │  Aurora Serverless│
                        └──────────────────┘
```

## Frontend

**Stack:** Next.js (App Router) + React + TypeScript

**Key Principles**
- Hybrid AI interaction: structured guided form for initial inputs + persistent chat for refinement, questions, and adjustments.
- Live collaborative experience — multiple users see plan changes, risk updates, and scope shifts in near real time.
- Role-aware views (PM, Engineer, PO, Leadership) that surface the right information without requiring meetings.

**Primary Screens / Flows**
1. **Plan Creation** — Guided form (goal, constraints, stakeholder notes) → AI generates plan → user reviews and edits in the plan canvas.
2. **Plan Canvas** — Visual timeline / critical path view with phases, milestones, dependencies, features, and risks. Inline editing + chat sidebar.
3. **Program Roll-up** — Multi-project view of health, timeline, and risks.
4. **Notifications & Activity** — Push-style alerts + living dashboard of changes and impacts.

**Realtime**
- WebSocket or AppSync subscriptions for live plan updates, presence, and notifications.

## Backend

**Approach:** Serverless-first on AWS where practical. Modular boundaries even if starting as fewer services.

**Core Responsibilities**
- Plan CRUD and versioning
- Signal processing (scope changes, dependency updates, risk/issue creation) that trigger automatic plan adjustments
- AI orchestration (calls to Grok, prompt management, response parsing)
- Realtime event publishing
- Auth and multi-tenancy
- Summaries and natural-language query handling

**Suggested Services / Functions**
- Plan Service — core domain logic
- AI Orchestrator — handles generation, adjustment, risk suggestion, summarization, and Q&A
- Event / Signal Processor — reacts to changes and decides when to invoke AI for plan updates
- Notification Service — pushes updates to relevant users
- Auth Service — email/password + magic link (expandable to SSO later)

**Data Store**
- Primary: DynamoDB (or Aurora Serverless if relational needs dominate early)
- Designed for multi-tenant isolation from the start
- Plan versions and audit trail for changes (especially AI-driven ones)

## AI Layer

**Provider:** Grok (xAI)

**Design Goal:** Users should be able to use AI heavily. Plan generation, adjustments, chat, risk suggestions, and summaries should feel abundant. Cost controls should exist (caching, prompt efficiency, optional rate awareness) but should not make the AI experience feel restricted during normal use.

**User Interaction Model (Hybrid)**
1. User fills a guided form (goal/problem statement, constraints, stakeholder notes).
2. System sends structured + natural language context to Grok → receives a full plan.
3. User reviews the generated plan in the canvas.
4. Ongoing chat sidebar allows:
   - Questions about the plan
   - Requests for refinements
   - Explanations of risks or timeline changes
5. Manual edits are captured; the system can use them to improve future generations (learning loop).

**What AI Does**
- Generate full initial plans from goals + constraints
- Automatically adjust timelines, critical path, and scope when signals change (scope, dependencies, risks)
- Proactively identify and suggest risks, assumptions, and gaps
- Summarize plan health, changes, and impacts for different roles
- Answer natural-language questions about the plan or program
- Learn from user edits to improve future generations

**AI Triggers**
- Explicit user request (generate, refine, ask)
- System events (scope change, dependency blocked/completed, new risk/issue)
- Scheduled or on-demand summaries

**Guardrails**
- All AI-proposed plan changes are visible and can be accepted, edited, or rejected by the PM
- Clear attribution of what was AI-generated vs. human-edited
- Version history for every significant change

## Cloud Infrastructure (AWS)

**Serverless-first where practical, cost-conscious by design**

Because this is an exploration/testing application:
- Prefer pay-per-use services (Lambda, DynamoDB on-demand, API Gateway) over always-on infrastructure.
- Avoid multi-region, Disaster Recovery setups, and high-availability patterns that add cost without clear benefit.
- Target reasonable reliability for a testing tool (not a production SLA of 99.9%+).
- Security baseline remains important: encryption in transit/at rest, proper auth, and tenant isolation.

**Suggested Services**
- Compute: AWS Lambda
- API: API Gateway (REST + WebSocket) or AppSync
- Database: DynamoDB (on-demand capacity)
- Auth: Amazon Cognito (or lightweight custom + Cognito later)
- Realtime: API Gateway WebSockets or AppSync subscriptions
- Storage: S3 (for any file attachments or exports)
- Observability: CloudWatch (basic)
- Secrets: AWS Secrets Manager / Parameter Store

**Environments**
- Development
- Staging (can be lightweight)
- Production (single region is fine)

**Security Baseline (v1)**
- Encryption in transit and at rest
- Multi-tenant data isolation
- Designed so stronger controls can be added later if the product moves beyond testing

## CI/CD

**Tooling:** GitHub Actions

**Pipeline Stages**
1. Lint + type check + unit tests
2. BDD / Cucumber tests (Gherkin feature files)
3. Build frontend (Next.js) and backend packages
4. Deploy to staging on merge to main (or via PR preview)
5. Manual or automated promotion to production
6. Database migrations (if applicable) run as part of deploy

**Practices**
- Preview environments for pull requests (especially frontend)
- Automated testing on every PR
- Infrastructure as code (AWS CDK or Terraform) checked into the repo

## BDD with Cucumber / Gherkin

**Approach:** Use AI to generate Gherkin feature files and step definitions *before* generating implementation code. The BDD specs act as deterministic context for subsequent code generation.

**Why**
- Gives AI a clear, executable specification of behavior.
- Creates living documentation that stays close to the domain language.
- Provides a stable contract that code must satisfy.
- Fits the exploration goal of modern, AI-assisted development.

**Workflow**
1. Describe a capability in natural language (or point AI at a domain contract / user story).
2. AI generates `.feature` files (Gherkin).
3. AI generates step definition skeletons (TypeScript/JavaScript with Cucumber).
4. Humans review and adjust the features and steps.
5. AI generates the service / domain / API code that makes the steps pass.
6. Cucumber runs in CI as a required check.

**Example Structure**
```
features/
  plan_creation.feature
  risk_raised.feature
  plan_adjustment.feature
step_definitions/
  plan_steps.ts
  risk_steps.ts
  common_steps.ts
```

**Example Feature (illustrative)**
```gherkin
Feature: Plan stays accurate when a risk is raised

  Scenario: Raising a high-severity risk proposes a plan adjustment
    Given a plan exists for the current tenant
    And the plan has an active critical path
    When a user raises a high-severity risk on the plan
    Then a PlanAdjustmentProposed event is published
    And the project manager receives a notification
    And the proposed adjustment can be accepted or rejected
```

**Conventions**
- Features live close to the service or domain they describe.
- Prefer domain language from the solution architecture contracts (Plan, Risk, WorkItem, etc.).
- Keep scenarios focused on observable behavior, not implementation details.
- Step definitions should be thin — they call services or APIs rather than containing business logic.
- Generated features and steps are reviewed before code generation proceeds.

**CI Integration**
- Cucumber runs on every pull request.
- Failing scenarios block merge.
- Feature files are treated as first-class artifacts alongside OpenAPI contracts and event schemas.

## Key Workflows

### 1. Create a Plan
User → Guided form → AI Orchestrator (Grok) → Generated plan → Plan Canvas → User edits/accepts → Saved as version 1

### 2. Signal Updates the Plan
User (any role) raises risk / changes scope / updates dependency  
→ Signal Processor  
→ AI Orchestrator evaluates impact  
→ Proposed plan adjustment  
→ PM reviews (or auto-applies with notification, depending on severity)  
→ Live update pushed to all viewers

### 3. Ask a Question
User types in chat → AI Orchestrator (with current plan context) → Grok → Answer streamed back in chat

### 4. Live Collaboration
Multiple users open the same plan → WebSocket/AppSync subscription → Changes and AI suggestions appear in real time

## Open Technical Questions

- Exact database choice (DynamoDB vs Aurora Serverless) once data model is more detailed
- How aggressively AI auto-applies adjustments vs. always requiring PM approval
- Presence and conflict resolution strategy for simultaneous edits
- Cost controls and caching strategy for Grok API calls
- When and how to introduce external tool webhooks (post-v1)

---

*This document defines the initial technical direction for Pathwright. It should evolve as we prototype the AI interaction and validate the live collaborative experience.*
