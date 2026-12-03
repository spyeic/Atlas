import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const baseURL = process.env.MILEMARK_BASE_URL ?? 'http://127.0.0.1:4173'
const browsers = (process.env.MILEMARK_BROWSERS ?? 'chromium,firefox,webkit').split(',')

export default defineConfig({
  testDir: '.',
  testMatch: '*.pw.mjs',
  outputDir: 'artifacts/run',
  reporter: [['list'], ['json', { outputFile: fileURLToPath(new URL('./artifacts/results.json', import.meta.url)) }]],
  timeout: 30_000,
  workers: 2,
  use: {
    baseURL,
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  // Headless Chromium needs SwiftShader for WebGL so the vector map, not its fallback, is under test.
  projects: browsers.map((browserName) => ({ name: browserName, use: { browserName, ...(browserName === 'chromium' ? { launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } } : {}) } })),
  webServer: process.env.MILEMARK_BASE_URL ? undefined : {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
})
