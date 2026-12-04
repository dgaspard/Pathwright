Feature: Create a plan from a goal

  Scenario: Project manager generates a plan
    Given I am an authenticated project manager in a tenant
    When I submit a goal and basic constraints
    Then a plan is created with phases and milestones
    And the plan is visible in the plan list
