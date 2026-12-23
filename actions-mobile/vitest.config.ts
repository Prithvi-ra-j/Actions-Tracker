import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/core/**/*.test.ts', 'src/db/**/*.test.ts', 'src/native/**/*.test.ts', 'src/data/**/*.test.ts', 'src/ui/**/*.test.ts'],
  },
});
