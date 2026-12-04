@wip @phase1
Feature: A PM decides on proposed plan adjustments

  Phase 1 specification, written before the code. These scenarios are tagged @wip and are excluded
  from the default run (see cucumber.mjs). Run them with: npm run test:bdd -- --tags @wip
  Remove @wip once the accept/reject endpoints and step definitions exist.

  Background:
    Given I am an authenticated project manager in a tenant
    And a plan exists for the current tenant
    And a team member belongs to the tenant
    And the team member has raised a high-severity risk on the plan
    And the plan has a pending adjustment proposed by the AI

  Scenario: PM accepts a proposed adjustment
    When the project manager accepts the proposed adjustment
    Then the plan dates move as proposed
    And a PlanAdjusted event is published
    And the plan has a new version attributed to the AI
    And the adjustment is no longer pending

  Scenario: PM rejects a proposed adjustment
    When the project manager rejects the proposed adjustment
    Then the plan dates are unchanged
    And no PlanAdjusted event is published
    And the adjustment is marked rejected

  Scenario: A team member cannot decide on an adjustment
    When the team member tries to accept the proposed adjustment
    Then the request is refused as forbidden
    And the adjustment is still pending

  Scenario: An adjustment can only be decided once
    Given the project manager has accepted the proposed adjustment
    When the project manager accepts the proposed adjustment again
    Then the request is refused as a conflict
