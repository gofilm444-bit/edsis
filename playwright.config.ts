import { defineConfig, devices } from "@playwright/test";

const webPort = Number(process.env.E2E_WEB_PORT ?? 3001);
const apiPort = Number(process.env.E2E_API_PORT ?? 4000);
const webUrl = `http://localhost:${webPort}`;
const apiUrl = `http://localhost:${apiPort}/api/v1`;

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: webUrl,
    trace: "retain-on-failure",
    screenshot: "only-on-failure"
  },
  webServer: [
    {
      command: "npm run dev:api",
      url: `${apiUrl}/health`,
      reuseExistingServer: true,
      timeout: 120_000
    },
    {
      command: "npm run dev:e2e -w @edsis/web",
      url: webUrl,
      reuseExistingServer: true,
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_API_URL: apiUrl
      }
    }
  ],
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] }
    }
  ]
});

