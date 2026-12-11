/**
 * End-to-end tests of the minimap in OpenIDEA's own workbench, in a browser: OpenIDEA's Vite serves its UI with
 * in-memory backends, and the tests put Code Scroll's panels and preview overlay into it the way the desktop app
 * does. Run with `bun run e2e`; OPENIDEA_DIR points at an OpenIDEA checkout (default ../examples/openidea).
 */
import { defineConfig, devices } from "@playwright/test";
import { OPENIDEA } from "./harness";

const PORT = Number(process.env.CODE_SCROLL_E2E_PORT ?? 1460);

export default defineConfig({
  testDir: ".",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  outputDir: "../build/e2e-results",
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "../build/e2e-report" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1400, height: 900 },
    trace: "retain-on-failure",
    screenshot: "off",
  },
  projects: [
    // The desktop app on macOS renders with WebKit; Linux and Windows builds use WebKitGTK and WebView2 (Chromium).
    { name: "webkit", use: { ...devices["Desktop Safari"], viewport: { width: 1400, height: 900 } } },
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1400, height: 900 } } },
  ],
  webServer: {
    command: `pnpm exec vite --port ${PORT} --strictPort`,
    cwd: OPENIDEA,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: "ignore",
    stderr: "ignore",
  },
});
