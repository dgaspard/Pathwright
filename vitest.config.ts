import { defineConfig } from 'vitest/config';

// Vitest is for non-trivial pure domain logic only. Behavior is verified by Cucumber (see features/).
export default defineConfig({
  test: {
    include: ['packages/**/*.test.ts', 'services/**/*.test.ts'],
    environment: 'node',
  },
});
