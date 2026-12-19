import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results/playwright',
  use: { baseURL: 'http://127.0.0.1:4173', channel: 'msedge' },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort --bypass-lock', url: 'http://127.0.0.1:4173', env: { VITE_CASINO: 'false', VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '', VITE_SPACE_BACKEND: 'false', VITE_TANK_RANKED: 'false' } },
})
