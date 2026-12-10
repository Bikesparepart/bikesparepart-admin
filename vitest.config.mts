import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Dates are parsed/formatted in a fixed zone so assertions do not depend on the machine.
    env: { TZ: 'Asia/Kolkata' },
  },
});
