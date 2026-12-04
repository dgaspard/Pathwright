# Pathwright: Project Vision

**Status:** Draft  
**Date:** December 2026  
**Primary Audience:** Project / Program Managers

## One-Sentence Vision

An AI-native program and project planning platform that generates complete plans from high-level goals and keeps those plans automatically accurate as work progresses — eliminating the manual updates, stale plans, and coordination meetings that plague teams today.

## The Problem

Tools like Jira and Azure DevOps excel at agile delivery tracking but stop there. Project and program managers are left stitching together ideation, planning, delivery, operational readiness, and adoption using spreadsheets, documents, and meetings. 

The result:
- Plans are created manually and go stale the moment real work begins.
- Scope, dependency, and risk changes are not reflected in the plan without human effort.
- Teams manage their own piece and must communicate impacts outside the system.
- Leadership and other stakeholders lack a living view of health, risks, and timeline reality.

## Success Criteria

A customer says the product has succeeded when:

- Project plans stay accurate automatically as work progresses.
- The percentage of active plans that remain up-to-date without manual edits is high.
- Status and coordination meetings are meaningfully reduced.

## Primary User

**Project / Program Managers** are the center of gravity. The product is designed first for their workflow of creating, maintaining, and communicating plans across programs.

## Core Value Proposition

1. **AI generates full plans** from a plain-language goal, constraints (timeline, budget, team size, tech stack), and stakeholder notes.
2. **Plans stay alive** — the system automatically adjusts timelines, critical path, and scope when:
   - Scope is added, removed, or reprioritized
   - Dependencies are blocked or completed
   - Anyone raises a risk, issue, or blocker
3. **Everyone sees impact** without meetings. Engineers, Product Owners, and Leadership can raise signals, see how their work affects the plan, and approve or request scope changes.
4. **Living visibility** via push notifications and role-appropriate dashboards.

## V1 Scope (First-Class Capabilities)

- Ideation and opportunity framing
- Feature / backlog creation directly linked to the plan
- Delivery tracking with automatic plan adjustment
- Multi-project and program roll-up

### Core Objects

- Programs and Projects
- Goals / Outcomes / Opportunities
- Phases, Milestones, and Dependencies
- Features / Deliverables / Work items
- Risks, Issues, and Decisions

### What Makes an AI-Generated Plan “Good Enough”

- Clear dependencies and critical path
- Clear scope broken into features and deliverables
- Identifies likely risks and assumptions
- Easy to edit, with the AI learning from those edits

## Long-Term Direction

The product aims to become the place many teams do both planning **and** day-to-day delivery, progressively replacing the need for separate ticket tools (Jira, Azure DevOps, etc.) for those teams.

## Explicit Non-Goals (v1 and near-term)

- Not a customer support or ITSM tool
- Not a full resource / capacity planning or HR system
- Not a full OKR or strategy management platform

## Stakeholder Experiences

| Role                  | What They Can Do                                      | Value They Receive                          |
|-----------------------|-------------------------------------------------------|---------------------------------------------|
| Project/Program Mgr   | Generate & refine plans, manage programs              | Plans that stay accurate automatically      |
| Engineers / Devs      | Raise risks/blockers, see impact of their work       | Less surprise, fewer status meetings        |
| Product Owners        | Approve/request scope changes, link features          | Alignment between product and project plan  |
| Leadership            | View program roll-ups, health, and risks              | Real-time visibility without chasing people |
| Customers (optional)  | Provide goals/notes that feed plan generation         | Indirect influence on delivery reality      |

## Key Principles

- **The plan is the living source of truth.**
- **AI does the heavy lifting of creation and maintenance; humans steer.**
- **Signals from any role can update the plan.**
- **Visibility replaces meetings.**

## Open Questions for Next Phase

- Exact AI interaction model (chat, structured form, hybrid)
- Depth of work-item tracking in early versions versus progressive replacement of Jira/ADO
- How support/ops readiness and adoption are handled (reminders vs. first-class objects)
- Pricing and packaging model
- Positioning and messaging around the name Pathwright

---

*This document is the starting vision. It should be refined as we validate with real Project Managers and begin discovery.*
