Feature: Plan stays accurate when a risk is raised

  Scenario: Raising a high-severity risk proposes a plan adjustment
    Given I am an authenticated project manager in a tenant
    And a plan exists for the current tenant
    And a team member belongs to the tenant
    When the team member raises a high-severity risk on the plan
    Then a RiskRaised event is published
    And a PlanAdjustmentProposed event is published
    And the project manager receives a notification
