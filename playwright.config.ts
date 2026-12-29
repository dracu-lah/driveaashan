import { defineConfig, devices } from '@playwright/test';

// Worktrees run side by side, so the port can be moved with PORT.
const port = Number(process.env.PORT ?? 4173);

export default defineConfig({
  // Software rendering on a busy computer needs it.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  testDir: 'tests/browser',
  use: {
    baseURL: `http://localhost:${port}`,
    // A build with a count or a recording must not reach those services from a test (tests/browser/counting.ts).
    launchOptions: { args: ['--host-resolver-rules=MAP *cloudflareinsights.com ~NOTFOUND, MAP *.clarity.ms ~NOTFOUND, MAP c.bing.com ~NOTFOUND'] },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Runs side by side in one folder share a finished build: `npm run build`, then PREBUILT=1.
    command: `${process.env.PREBUILT ? '' : 'npm run build && '}npm run preview -- --port ${port} --strictPort${process.env.PREBUILT ? ' --bypass-lock' : ''}`,
    port,
    reuseExistingServer: false,
  },
});
